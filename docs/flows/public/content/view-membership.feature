@flow:PUB-PAGE-MEMBERSHIP @role:public @ui-verified
Feature: Read the Membership page
  As a visitor I want to understand student membership and partner plans so that I know what membership costs and includes.

  Background:
    Given I am signed out and I open the "Membership" page

  Scenario: Visitor reads membership details
    When the page loads
    Then I see "Membership" and the heading "Free once your admission is verified."
    And I see that students never pay for membership
    And I see the "AARVETHU" student membership card marked "Free"
    And I see the partner plans, including "Guide membership" and "Guide CRM"
    And I see the note that internships and placements are not guaranteed

  Scenario: Visitor follows the sign-in action
    When I choose "Student sign in"
    Then the login page opens on the student tab

  Scenario: Visitor reads the fee and refund policies
    When I choose the fee schedule link
    Then the "Fee & Charges Schedule" page opens
    And the refund policy link opens the "Refund Policy" page
