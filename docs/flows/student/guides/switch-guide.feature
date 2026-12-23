@flow:STU-GUIDES-SWITCH @role:student @ui-verified
Feature: Switch to another guide
  As a student I want to choose a different guide so that I can get help from someone else.

  Background:
    Given I am signed in as a student and I open the "Get Guidance" page for a college

  Scenario: Student switches guide
    When I cancel my waiting request to the first guide
    And I choose another guide for the same college
    And I choose "Send request — free"
    Then a new request is created for the second guide
    And my previous request shows "Cancelled"

  Scenario: Student cannot have two waiting requests for the same guide
    Given I already have a waiting request to a guide
    When I choose that same guide again
    Then I cannot send a duplicate request for the same college and guide

  Scenario: No other guide is available
    Given the chosen college has only one guide
    Then I am told that no other guide is available for that college
    And I can still keep my current request
