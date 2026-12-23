@flow:STU-DASH-EXPLORE @role:student @ui-verified
Feature: Open college search from the dashboard
  As a student I want to jump from my dashboard to college search so that I can start exploring.

  Background:
    Given I am signed in as a student and I open the "Dashboard"

  Scenario: Student opens search
    When I choose "Explore colleges"
    Then the college search page opens
    And I can browse and filter colleges

  Scenario: Student opens the saved colleges list
    When I choose "Browse" in the "Saved Colleges" card
    Then the "Saved Colleges" page opens
    And my saved colleges are listed

  Scenario: Student opens top-rated colleges
    When I choose "See more →" in "Top-rated colleges"
    Then the full college list opens
