@flow:COLL-PROFILE-SUBMIT-VERIFY @role:college @ui-verified
Feature: Submit the profile for verification
  As a college partner I want to submit my completed profile so that AARVETHU can verify my college.

  Background:
    Given I am signed in as a college partner and I open the "Profile" tab of the college console

  Scenario: College submits the profile
    When my required profile cards are filled
    And I choose "Submit for verification"
    Then my college profile is sent to the AARVETHU team for review
    And the profile shows that it is submitted for verification

  Scenario: Required details are missing
    Given a required card is still incomplete
    When I try to submit
    Then I see what is missing
    And my profile is not submitted

  Scenario: Profile is already submitted or verified
    Then the submit action is not offered again
    And my existing status stays shown
