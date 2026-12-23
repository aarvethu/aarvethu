@flow:PUB-PAGE-SUPPORT @role:public @ui-verified
Feature: Read Support options
  As a student I want to raise and track a support ticket so that I can get help with my account or application.

  Background:
    Given I am signed in as a student and I open the "AARVETHU Support" page

  Scenario: Student raises a support ticket
    When I type a subject in "Subject (1–200 characters)"
    And I choose a category
    And I describe the issue in "Describe the issue (up to 4000 characters)"
    And I submit the ticket
    Then the new ticket appears under my tickets with its subject, category and date

  Scenario: Student has no tickets yet
    Given I have never raised a ticket
    When I open the page
    Then I see "You have no support tickets yet."

  Scenario: Visitor who is not signed in as a student
    Given I am signed out
    When I open the support page
    Then I am asked to sign in as a student before I can raise or view tickets
