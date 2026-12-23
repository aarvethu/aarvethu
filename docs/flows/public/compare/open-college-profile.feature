@flow:PUB-COMPARE-PROFILE @role:public @ui-verified
Feature: Open a compared college's profile
  As a student I want to open a compared college profile so that I can read more detail before deciding.

  Background:
    Given I am signed in as a student and I open the "Compare" page with at least one college

  Scenario: Student opens a profile from the comparison
    When I choose "View College Profile →" under a college
    Then that college profile opens
    And I can return to the comparison with the browser back action

  Scenario: Profile shows my save and compare state
    Then the saved state of the college matches my comparison
    And the "Comparing" button is shown for colleges in the comparison

  Scenario: Signed-out visitor is asked to sign in
    Given I am signed out
    When I open the "Compare" page
    Then I am asked to sign in as a student and I cannot see a comparison
