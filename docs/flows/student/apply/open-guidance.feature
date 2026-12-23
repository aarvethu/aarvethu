@flow:STU-APPLY-GUIDANCE @role:student @ui-verified
Feature: Open free guidance from the wizard
  As a student I want to ask for guidance from the application form so that someone can help me choose right.

  Background:
    Given I am signed in as a student and I am on the application page

  Scenario: Student opens guidance from an information listing
    When I see "Information Listing — Guidance Only"
    And I choose "Get free guidance"
    Then the guides page opens focused on that college
    And no application is started

  Scenario: Student returns to the college profile
    When I choose "Back to college profile"
    Then the college profile opens

  Scenario: Student uses guidance on a verified college
    When I leave the wizard to the guides page and later return
    Then my draft is still available from the dashboard
